import { Navbar } from "@/components/sections/navbar";
import { HeroSection } from "@/components/sections/hero-section";
import { WaitlistForm } from "@/components/sections/waitlist-form";
import { BentoFeatures } from "@/components/sections/bento-features";
import { FloatingMobileNav } from "@/components/sections/floating-mobile-nav";
import { Footer } from "@/components/sections/footer";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--bg-obsidian)] text-white">
      <Navbar />
      <main>
        <HeroSection />
        <WaitlistForm />
        <BentoFeatures />
      </main>
      <Footer />
      <FloatingMobileNav />
    </div>
  );
}
