# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 평일용 (weekday)
# 설명 - 시간대별 모델의 특성공학·신경망·보정을 실행합니다.

"""Portable inference for the frozen hourly model/correction selection. No targets accepted."""
import os
for _name in ['OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','VECLIB_MAXIMUM_THREADS']:
 os.environ.setdefault(_name,'1')
from pathlib import Path
import numpy as np,pandas as pd,joblib,torch
from torch import nn
from threadpoolctl import threadpool_limits

# 시계열 신경망의 인코더와 출력층을 정의합니다.
class SequenceNet(nn.Module):
 # 학습된 구성과 실행에 필요한 모델 또는 네트워크를 초기화합니다.
 def __init__(self,name,channels,caldim):
  super().__init__();self.name=name
  if name in ['LSTM','GRU']:self.encoder=getattr(nn,name)(channels,32,batch_first=True)
  elif name=='TCN':self.layers=nn.ModuleList([nn.Conv1d(channels,32,3,dilation=1),nn.Conv1d(32,32,3,dilation=2),nn.Conv1d(32,32,3,dilation=4)])
  else:
   self.projection=nn.Linear(channels,32);self.position=nn.Parameter(torch.zeros(1,14,32));self.encoder=nn.TransformerEncoder(nn.TransformerEncoderLayer(32,4,dim_feedforward=64,dropout=.1,batch_first=True),num_layers=1)
  self.head=nn.Sequential(nn.Linear(32+caldim,64),nn.ReLU(),nn.Linear(64,channels))
 # 과거 시계열과 달력 특성을 신경망에 전달해 기본 예측을 계산합니다.
 def forward(self,history,calendar):
  if self.name in ['LSTM','GRU']:encoded=self.encoder(history)[0][:,-1]
  elif self.name=='TCN':
   encoded=history.transpose(1,2)
   for layer in self.layers:encoded=torch.relu(layer(nn.functional.pad(encoded,(2*layer.dilation[0],0))))
   encoded=encoded[:,:,-1]
  else:encoded=self.encoder(self.projection(history)+self.position)[:,-1]
  return self.head(torch.cat([encoded,calendar],dim=1))

# 시간대별 모델 선택·변환·보정을 적용하는 추론 구조를 정의합니다.
class HourlyPipeline:
 # 학습된 구성과 실행에 필요한 모델 또는 네트워크를 초기화합니다.
 def __init__(self,path=None):
  torch.set_num_threads(1);torch.backends.mkldnn.enabled=False
  with threadpool_limits(limits=1):self.package=joblib.load(path or Path(__file__).resolve().parents[1] / 'models' / 'selected_hourly_pipeline.joblib')
  self.slots=self.package['slots']
 # 저장 달력으로 날짜를 검증하고 시간대·요일·외선·연휴 특성을 만듭니다.
 def encode(self,dates):
  if isinstance(dates,(str,pd.Timestamp,np.datetime64)):dates=[dates]
  ds=pd.DatetimeIndex(pd.to_datetime(dates)).normalize().unique().sort_values();off=self.package['off_calendar']
  if len(ds)==0 or not ds.isin(off.index).all():raise ValueError('날짜는 저장된 달력 범위2022~2027 안에서 지정하세요.')
  if off.reindex(ds).any():raise ValueError('weekday 모델에는 평일 날짜만 지정하세요.')
  x=pd.DataFrame(np.tile(np.eye(len(self.slots),dtype=int),(len(ds),1)),columns=self.slots,index=pd.DatetimeIndex(np.repeat(ds.to_numpy(),len(self.slots)),name='수송일자'))
  x['외선']=x[self.slots].idxmax(1).map(self.package['frequency']).to_numpy()
  for dow,c in enumerate(['월','화','수','목','금']):x[c]=(x.index.dayofweek==dow).astype(int)
  lengths={}
  for date in ds:
   left=right=0
   for k in range(1,11):
    q=date-pd.Timedelta(days=k)
    if q not in off.index or not off.loc[q]:break
    left+=1
   for k in range(1,11):
    q=date+pd.Timedelta(days=k)
    if q not in off.index or not off.loc[q]:break
    right+=1
   lengths[date]=left+right+1
  x['연휴연장가능일수']=pd.Series(lengths).reindex(x.index).to_numpy();return x[self.package['input_columns']]
 # 연주기·추세 및 시간대·요일 상호작용 특성을 생성합니다.
 def features(self,x,level):
  z=x.astype(float).copy();phase=2*np.pi*(x.index.dayofyear.to_numpy()-1)/365.25;z['연주기_sin']=np.sin(phase);z['연주기_cos']=np.cos(phase);z=z[self.package['base_feature_columns']]
  if level>=1:
   trend=(x.index-pd.Timestamp('2023-01-01')).days.to_numpy()/365.25;z['연도추세']=trend;z['연주기2_sin']=np.sin(2*phase);z['연주기2_cos']=np.cos(2*phase)
  if level>=2:
   z['연주기3_sin']=np.sin(3*phase);z['연주기3_cos']=np.cos(3*phase)
   for h in self.slots:z[h+'별연도추세']=x[h].to_numpy()*trend
   for h in ['월','화','수','목','금']:z[h+'요일별연도추세']=x[h].to_numpy()*trend
  return z
 # 기본 모델을 실행하고 target 변환을 원래 인원 단위로 역변환합니다.
 def _base(self,b,x):
  if b['kind']=='sequence':
   end=pd.DatetimeIndex(x.index).max();start=pd.Timestamp(b['train_end'])+pd.Timedelta(days=1);ds=pd.date_range(start,end);off=self.package['off_calendar'];ds=ds[~off.reindex(ds).to_numpy()];future=self.encode(ds);cal=self.features(future,1).groupby(level=0,sort=True).mean().to_numpy();vc=((cal-b['calendar_mean'])/b['calendar_std']).astype('float32')
   net=SequenceNet(b['name'],len(self.slots),len(b['calendar_mean']));net.load_state_dict(b['state']);net.eval();history=list(b['normalized_history'].copy());pred=[]
   with torch.no_grad():
    for c in vc:
     estimate=net(torch.tensor(np.stack(history[-14:]))[None],torch.tensor(c)[None]).numpy()[0];counts=np.maximum(estimate*b['std']+b['mean'],0);pred.append(counts);history.append(((counts-b['mean'])/b['std']).astype('float32'))
   pos=ds.get_indexer(x.index.unique());assert (pos>=0).all();return np.asarray(pred)[pos].ravel()
  z=self.features(x,b['fe'])[b['columns']].copy();numeric=b['numeric']
  if b['xm'] in ['log','log_minmax']:z[numeric]=np.sign(z[numeric])*np.log1p(abs(z[numeric]))
  if b['xscaler'] is not None:z[numeric]=b['xscaler'].transform(z[numeric])
  if b['kind']=='torchgd':
   net=b['net'];net.eval()
   with torch.no_grad():p=net(torch.tensor(b['sx'].transform(z.to_numpy()),dtype=torch.float32)).numpy()
   p=b['sy'].inverse_transform(p).ravel()
  else:
   with threadpool_limits(limits=1):p=b['model'].predict(z.to_numpy())
  if b['yscaler'] is not None:p=b['yscaler'].inverse_transform(p[:,None]).ravel()
  if b['ym'] in ['log','log_minmax']:p=np.expm1(p)
  return np.maximum(np.asarray(p,float),0)
 # 학습된 잔차·배율·기울기 또는 절편 보정값을 계산합니다.
 def _delta(self,m,z):
  if m['kind']=='constant':return np.full(len(z),m['value'])
  if m['kind']=='ratio':return z[:,0]*m['value']
  if m['kind']=='affine':return m['model'].predict(z[:,0,None])-z[:,0]
  with threadpool_limits(limits=1):return m['model'].predict(z)
 # 날짜를 검증하고 해당 모델의 승차·하차 예측을 계산합니다.
 def predict(self,dates,target):
  if target not in ['승차','하차']:raise ValueError('승차 또는 하차를 지정하세요.')
  x=self.encode(dates)
  if x.index.min()<=pd.Timestamp(self.package['train_end']):raise ValueError('학습 종료일 이후의 평일만 예측할 수 있습니다.')
  components=self.package['components'][target];hours=x[self.slots].idxmax(1).to_numpy();cache={};f2=None
  # 기본 모델·보팅·보정 구성의 예측을 계산하고 같은 요청에서 재사용합니다.
  def evaluate(name):
   nonlocal f2
   if name in cache:return cache[name]
   c=components[name]
   if c['kind']=='base':p=self._base(c['bundle'],x)
   elif c['kind']=='ensemble':p=np.sum(np.asarray([evaluate(s) for s in c['members']])*np.asarray(c['weights'])[:,None],axis=0)
   elif c['kind']=='correction':
    base=evaluate(c['base'])
    if f2 is None:f2=self.features(x,2).to_numpy()
    z=np.column_stack([base,f2]);core=self.package['correctors'][target][c['core']]
    if core['scope']=='global':delta=self._delta(core['model'],z)
    else:
     delta=np.zeros(len(x))
     for h in self.slots:
      mask=hours==h;delta[mask]=self._delta(core['models'][h],z[mask])
    p=base+c['strength']*delta
    if 'offset' in c:
     offset=c['offset'];offset=np.array([offset[h] for h in hours]) if isinstance(offset,dict) else offset;p=p+c['offset_strength']*offset
    p=np.maximum(p,0)
   else:raise ValueError('Unsupported component '+name)
   assert np.isfinite(p).all();cache[name]=p;return p
  out=np.zeros(len(x))
  for h,name in self.package['selected_by_hour'][target].items():
   mask=hours==h;out[mask]=evaluate(name)[mask]
  return pd.DataFrame({'수송일자':x.index,'시간대':hours,'예측':out})
