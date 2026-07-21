import AppNav from "./components/AppNav";

export const metadata = {
  title: "Book Knowledge Manager",
  description: "Esplora la biblioteca digitale generata da classify_desktop_ebooks.py",
};

export default function RootLayout({ children }) {
  return (
    <html lang="it">
      <body style={{ margin: 0 }}>
        <AppNav />
        {children}
      </body>
    </html>
  );
}
