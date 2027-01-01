// The page works without this script. It only marks the layer of the island
// that is on screen, offers the download for the system of the visitor, and
// copies the commands.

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

// The names are those of scripts/releases.py. What the browser says about the
// system stays here: nothing is sent.
async function visitorSystem() {
  const { userAgent: agent, userAgentData: data, maxTouchPoints } = navigator;
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  if (/Android|iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && maxTouchPoints > 1)) return "phone";
  if (/Windows NT/.test(agent)) return "windows";
  if (/Macintosh/.test(agent)) return "macos";
  if (/X11;.*Linux aarch64/.test(agent)) return "linux-arm";
  if (!/X11;.*Linux x86_64/.test(agent)) return null;
  // Chromium writes x86_64 on every Linux, and tells the truth when asked.
  const real = await data?.getHighEntropyValues(["architecture", "bitness"]).catch(() => null);
  if (real?.bitness === "32") return null;
  return real?.architecture === "arm" ? "linux-arm" : "linux";
}

const systems = document.querySelector(".systems");

if (systems) {
  const system = await visitorSystem();
  // Each system has a hidden button, and a place in the list of the others.
  const own = document.querySelectorAll(`[data-for="${system}"]`);
  for (const element of own) element.hidden = !element.hidden;
  if (own.length > 0 && system !== "phone") {
    const title = systems.querySelector("summary");
    title.textContent = title.dataset.others;
    systems.open = false;
  }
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
