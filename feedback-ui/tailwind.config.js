/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}", // Check this line carefully!
  ],
  theme: {
    extend: {
      colors: {
        brand: "#3b82f6", // Adding a custom blue for your project
      }
    },
  },
  plugins: [],
}