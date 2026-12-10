import { buildGallery } from '../scripts/galleri';
import { SHOTS_DIR } from './fixtures';

/** Efter körningen: galleriet över alla skärmdumpar, `screenshots/index.html`. */
export default async function globalTeardown(): Promise<void> {
  const file = await buildGallery(SHOTS_DIR);
  if (file) console.log(`\nGalleriet: ${file}`);
}
