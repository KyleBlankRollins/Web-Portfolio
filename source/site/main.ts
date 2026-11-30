// Import CSS for proper Vite hot reload
import "./styles/index.css";

// Import components
import "./components/navigation/navigation";
import "./components/table-of-contents/table-of-contents";
import "./components/anchor-copy";
import "./static-blog-enhancement";
import "./post-masthead";
import "./components/icon/icon";
import "./components/image-lightbox/image-lightbox";
import "./components/theme-switcher/theme-switcher";
import "./components/admonition/admonition";
import { configureThemeSwitcher } from "./theme-config";

// Heavy, post-specific components load only on pages that use them, so Vite
// splits them (and GSAP) into their own chunks.
// If a chunk fails to load, the authored table or end state stays readable.
if (document.querySelector("kbr-chart")) {
  import("./components/chart/chart").catch((error: unknown) => {
    console.error("kbr-chart failed to load", error);
  });
}
if (document.querySelector("kbr-diagram")) {
  import("./components/diagram/diagram").catch((error: unknown) => {
    console.error("kbr-diagram failed to load", error);
  });
}

// Configure theme switcher with available themes
configureThemeSwitcher();

// Global tag navigation for individual blog post pages (main DOM)
function setupGlobalTagNavigation() {
  // Use event delegation on document for main DOM tag buttons
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;

    // Check if clicked element is a blog-tag button in main DOM
    if (target.matches(".blog-tag[data-tag]")) {
      e.preventDefault();

      const tag = target.getAttribute("data-tag");
      if (tag) {
        const blogUrl = new URL("/blog.html", window.location.origin);
        blogUrl.searchParams.set("tag", tag);
        window.location.href = blogUrl.href;
      }
    }
  });
}

// Set up when DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setupGlobalTagNavigation);
} else {
  // DOM is already ready
  setupGlobalTagNavigation();
}
