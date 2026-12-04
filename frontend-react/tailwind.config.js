/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EEF4FF",
          100: "#DCE8FF",
          600: "#0A46C6",
          700: "#0839A3",
          800: "#062D82",
        },
      },
    },
  },
  plugins: [],
};
