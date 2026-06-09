declare global {
  interface Window {
    process?: { env: { NODE_ENV: string } };
  }
}

window.process = window.process ?? { env: { NODE_ENV: import.meta.env.MODE } };
