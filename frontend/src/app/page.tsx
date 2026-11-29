import { AmazonBand } from "@/components/landing/amazon-band";
import { ClosingCta, Footer, Vision } from "@/components/landing/closing-cta";
import { Hero } from "@/components/landing/hero";
import { LandingHeader } from "@/components/landing/landing-header";
import { Gap, TryIt, WhatItDoes } from "@/components/landing/story";

export default function Home() {
  return (
    <>
      <LandingHeader />
      <main className="flex-1">
        <Hero />
        <Gap />
        <TryIt />
        <WhatItDoes />
        <AmazonBand />
        <Vision />
        <ClosingCta />
      </main>
      <Footer />
    </>
  );
}
