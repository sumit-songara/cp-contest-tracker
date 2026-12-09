// Shared nav: highlights the current page.
(() => {
  const nav = document.getElementById("topnav");
  if (!nav) return;
  const here = location.pathname;
  nav.innerHTML = `
    <a class="brand" href="/">cp/contests</a>
    <a href="/" class="${here === "/" ? "on" : ""}">Contests</a>
    <a href="/profile" class="${here === "/profile" ? "on" : ""}">My profile</a>`;
})();
