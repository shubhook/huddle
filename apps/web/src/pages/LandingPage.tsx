import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { Navbar } from "@/components/landing/Navbar";
import { PixelField } from "@/components/landing/PixelField";
import "@/components/landing/landing.css";

interface LandingPageProps {
  onOpenApp?: () => void;
  onGetStarted?: () => void;
}

/** One screen: what Huddle is, and a field to start a room. */
export function LandingPage({ onOpenApp, onGetStarted }: LandingPageProps) {
  return (
    <div className="landing">
      <PixelField />
      <Navbar onOpenApp={onOpenApp} />
      <main className="rails">
        <Hero onGetStarted={onGetStarted} />
      </main>
      <Footer onOpenApp={onOpenApp} />
    </div>
  );
}
