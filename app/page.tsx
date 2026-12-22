import Tool from '@/components/Tool';
import { CONTACT_URL } from '@/lib/format';

export default function Home() {
  return (
    <>
      <a className="skip" href="#tool">Skip to the tool</a>

      <header className="site-header">
        <div className="header-bar">
          <a href="https://encircle-ai.vercel.app/" className="logo">
            <img src="/logo-dark.svg" alt="Encircle Technologies" width={180} height={87} />
          </a>
          <a href={CONTACT_URL} className="btn">Start a Project</a>
        </div>
      </header>

      <main>
        <Tool />
      </main>

      <footer className="site-footer">
        Made by Encircle Technologies. <a href={CONTACT_URL}>Talk to an expert</a>
      </footer>
    </>
  );
}
