/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F4F6F8",
        surface: "#FFFFFF",
        ink: { DEFAULT: "#1B2430", muted: "#66707D" },
        border: "#E1E6EC",
        accent: { DEFAULT: "#16305A", dark: "#0F2340", light: "#E1E8F2" },
        secondary: { DEFAULT: "#3A6EA5", light: "#E4EEF8" },
        danger: { DEFAULT: "#B3402F", light: "#F7E4E0" },
      },
    },
  },
  plugins: [],
};
