import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = path.dirname(fileURLToPath(import.meta.url));
// Les routes API importent src/lib et src/commands du toolkit (un niveau au-dessus).
// Ce réglage permet à Next de tracer correctement ces fichiers hors du dossier web/.
const projectRoot = path.resolve(webDir, '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: projectRoot,
};

export default nextConfig;
