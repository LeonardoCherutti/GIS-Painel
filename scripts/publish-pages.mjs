import { cp } from 'node:fs/promises';

for (const item of ['index.html', 'favicon.ico', '.nojekyll', 'assets', 'bi', 'dados']) {
  await cp('dist/' + item, item, { recursive: true, force: true });
}
