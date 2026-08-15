/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F5F6F5",
        surface: "#FFFFFF",
        ink: { DEFAULT: "#1E2321", muted: "#6B716E" },
        border: "#E4E7E5",
        accent: { DEFAULT: "#1F8A5F", dark: "#166B49", light: "#DEF2E7" },
        secondary: { DEFAULT: "#2A5C8A", light: "#E2EDF6" },
        danger: { DEFAULT: "#B3402F", light: "#F7E4E0" },
        whatsapp: "#25D366",
      },
    },
  },
  plugins: [],
};
