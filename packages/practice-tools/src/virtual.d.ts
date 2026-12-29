/** Made by build.mjs while packing. */
declare module 'virtual:texts' {
  const texts: Record<string, Record<string, string>>;
  export default texts;
}
declare module 'virtual:css' {
  const css: string;
  export default css;
}
declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}
