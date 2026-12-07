/*
  Add personal shortcuts here.
  Example:
    const shortcuts = { gh: "https://github.com/YOUR_GITHUB" };
  Then /web/gh redirects to that destination.
*/
(() => {
  const shortcuts = {
    // "gh": "https://github.com/YOUR_GITHUB",
    // "mail": "mailto:YOUR_EMAIL@example.com"
  };
  const slug = new URLSearchParams(location.search).get("slug") || "";
  const title = document.getElementById("route-title");
  const message = document.getElementById("route-message");

  if (slug && Object.prototype.hasOwnProperty.call(shortcuts, slug)) {
    message.textContent = "Shortcut found. Redirecting…";
    location.replace(shortcuts[slug]);
    return;
  }
  title.textContent = slug ? "Shortcut not found." : "No shortcut specified.";
  message.textContent = slug
    ? 'There is no destination registered for "' + slug + '". Add it to assets/js/routes.js.'
    : "Use a path such as /web/gh. Add shortcuts in assets/js/routes.js.";
})();
