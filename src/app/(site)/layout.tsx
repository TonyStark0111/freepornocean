import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AgeGate from "@/components/AgeGate";
import TelegramSetup from "@/components/TelegramSetup";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TelegramSetup />
      <AgeGate />
      <Header />
      <main className="wrap main">{children}</main>
      <Footer />
    </>
  );
}
