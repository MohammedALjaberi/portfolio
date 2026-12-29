import { create } from "zustand";
import { persist } from "zustand/middleware";

interface PortfolioState {
  theme: "light" | "dark";
  language: "en" | "ar";
  activeSection: string;
  isScrolled: boolean;
  isMobileMenuOpen: boolean;
  isMusicOn: boolean;
  /** The visitor's own theme, while the music has borrowed the page. */
  ownTheme: "light" | "dark" | null;

  toggleTheme: () => void;
  borrowTheme: () => void;
  returnTheme: () => void;
  toggleLanguage: () => void;
  setActiveSection: (section: string) => void;
  setIsScrolled: (scrolled: boolean) => void;
  setIsMobileMenuOpen: (isOpen: boolean) => void;
  toggleMobileMenu: () => void;
  setMusicOn: (isOn: boolean) => void;
}

const opposite = (theme: "light" | "dark") => (theme === "dark" ? "light" : "dark");
const applyTheme = (theme: string) => document.documentElement.setAttribute("data-theme", theme);

const usePortfolioStore = create<PortfolioState>()(
  persist(
    (set) => ({
      theme: "light",
      language: "en",
      activeSection: "#home",
      isScrolled: false,
      isMobileMenuOpen: false,
      isMusicOn: false,
      ownTheme: null,

      toggleTheme: () =>
        set((state) => {
          const newTheme = opposite(state.theme);
          // Apply theme to DOM
          applyTheme(newTheme);
          // Choosing one during the music makes it theirs.
          return { theme: newTheme, ownTheme: null };
        }),

      borrowTheme: () =>
        set((state) => {
          const theme = opposite(state.theme);
          applyTheme(theme);
          return { theme, ownTheme: state.theme };
        }),

      returnTheme: () =>
        set((state) => {
          if (!state.ownTheme) return {};
          applyTheme(state.ownTheme);
          return { theme: state.ownTheme, ownTheme: null };
        }),

      toggleLanguage: () =>
        set((state) => {
          const newLang = state.language === "en" ? "ar" : "en";
          // Apply language and direction to DOM
          document.documentElement.lang = newLang;
          document.documentElement.dir = newLang === "ar" ? "rtl" : "ltr";
          return { language: newLang };
        }),

      setActiveSection: (section) => set({ activeSection: section }),
      setIsScrolled: (scrolled) => set({ isScrolled: scrolled }),
      setIsMobileMenuOpen: (isOpen) => set({ isMobileMenuOpen: isOpen }),
      toggleMobileMenu: () =>
        set((state) => ({ isMobileMenuOpen: !state.isMobileMenuOpen })),
      setMusicOn: (isOn) => set({ isMusicOn: isOn }),
    }),
    {
      name: "portfolio-storage",
      // Music never starts by itself, and a borrowed theme isn't a preference.
      partialize: (state) => {
        const { isMusicOn: _, ownTheme, ...kept } = state;
        return { ...kept, theme: ownTheme ?? state.theme };
      },
      onRehydrateStorage: () => (state) => {
        // Apply theme and language immediately after rehydration
        if (state) {
          document.documentElement.setAttribute("data-theme", state.theme);
          document.documentElement.lang = state.language;
          document.documentElement.dir =
            state.language === "ar" ? "rtl" : "ltr";
        }
      },
    }
  )
);

export default usePortfolioStore;
