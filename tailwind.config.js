/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F4F6FA",
        surface: "#FFFFFF",
        ink: { DEFAULT: "#111827", muted: "#667085" },
        border: "#E4E8F0",
        // Laranja vivo — cor de ação, chama atenção do cliente
        accent: { DEFAULT: "#FF6A2B", dark: "#E0551B", light: "#FFE7DA" },
        // Azul marinho — marca/identidade, usado em fundos e navegação
        brand: { DEFAULT: "#16305A", dark: "#0B1D3A", light: "#E1E8F2" },
        // Tom de apoio para badges/status "ok"
        secondary: { DEFAULT: "#0E7C86", light: "#DCF3F2" },
        danger: { DEFAULT: "#D64545", light: "#FBE4E4" },
      },
      boxShadow: {
        pop: "0 8px 24px -8px rgb(22 48 90 / 0.35)",
      },
    },
  },
  plugins: [],
};
