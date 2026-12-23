import "@/assets/tailwind.css";
import { createRoot } from "react-dom/client";
import { Popup } from "./popup";

if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
  document.documentElement.classList.add("dark");
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<Popup />);
