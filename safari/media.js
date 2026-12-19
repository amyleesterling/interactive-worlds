// Development and Other Lives use the local files. The Soph & Coco exporter
// substitutes just this URL for the public, read-only set of wildlife media.
const root=new URL('./assets/',import.meta.url);
export const media=path=>new URL(path,root);
