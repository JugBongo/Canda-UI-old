export function switchTheme(theme: string) {
  document.documentElement.classList.remove(
    "theme-ultDark",
    "theme-ultLight",
    "theme-GreenCDA"
  );
  if (theme !== "default") {
    document.documentElement.classList.add(theme);
  }
  localStorage.setItem("theme", theme);
}
