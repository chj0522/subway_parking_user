const themeInput = document.querySelector("#theme-toggle");
const themeButtons = document.querySelectorAll("[data-theme-choice]");
function updateThemeIcons() {
  themeButtons.forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === document.body.dataset.theme));
  });
}
themeButtons.forEach(button => {
  button.addEventListener("click", () => {
    themeInput.checked = button.dataset.themeChoice === "dark";
    themeInput.dispatchEvent(new Event("change"));
    updateThemeIcons();
  });
});
updateThemeIcons();
