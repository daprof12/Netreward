declare module 'qrcode' {
  interface QrTools { toDataURL(text: string, options?: { width?: number; margin?: number; errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): Promise<string> }
  export const toDataURL: QrTools['toDataURL'];
  const tools: QrTools | undefined; // depends on how the page is built
  export default tools;
}
