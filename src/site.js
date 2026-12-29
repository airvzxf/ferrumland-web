// The page works without this script. It only marks the layer of the island
// that is on screen, and copies the commands.

const links = document.querySelectorAll(".depth a");

if (links.length > 0) {
  const watcher = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        for (const link of links) {
          if (link.hash === `#${target.dataset.layer}`) link.setAttribute("aria-current", "true");
          else link.removeAttribute("aria-current");
        }
      }
    },
    // Only the line in the middle of the screen counts.
    { rootMargin: "-50% 0px -50% 0px" },
  );
  for (const section of document.querySelectorAll("[data-layer]")) watcher.observe(section);
}

for (const button of document.querySelectorAll(".copy")) {
  const label = button.textContent;
  button.hidden = false;
  button.addEventListener("click", async () => {
    const text = button.parentElement.querySelector("pre").textContent;
    try {
      await navigator.clipboard.writeText(text.trim() + "\n");
      button.textContent = button.dataset.done;
    } catch {
      button.textContent = button.dataset.failed;
    }
    setTimeout(() => (button.textContent = label), 2500);
  });
}
