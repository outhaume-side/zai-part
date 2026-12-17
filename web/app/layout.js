import './globals.css';

export const metadata = {
  title: 'zai-part — interface client',
  description:
    'Interface client du toolkit zai-part : chat, recherche web, génération d’images, vision, voix et vidéo, propulsés par z-ai-web-dev-sdk.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
