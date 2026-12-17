import "@fontsource/roboto";
import "./globals.css";
export const metadata = {
  title: "Pantry Tracker",
  description: "Track your pantry quantities and search your inventory.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
