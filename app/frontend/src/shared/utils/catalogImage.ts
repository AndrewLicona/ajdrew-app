export function catalogImage(src: string, width: number): string {
  const prefix = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;
  return src.replace(prefix, (uploadPath) => `${uploadPath}f_auto,q_auto,c_limit,w_${width}/`);
}
