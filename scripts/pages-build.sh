#!/usr/bin/env bash
# The build that Cloudflare Pages runs for each push. The public settings live here, so no dashboard field can be forgotten.
set -euo pipefail

export NUXT_SITE_INDEXABLE=true
export NUXT_PUBLIC_SITE_URL=https://boarding-score.fadl.info
export NUXT_PUBLIC_AI_PROVIDERS=openrouter

pnpm exec playwright install chromium-headless-shell

# The share images need a browser, and the build machine gives no root to install what it needs.
# So if it cannot draw text yet, the missing Ubuntu packages are unpacked into a folder of our own.
draws_text="import('@playwright/test').then(async ({ chromium }) => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.setContent('<b>Text</b>')
  const width = await page.evaluate(() => document.querySelector('b').offsetWidth)
  await browser.close()
  if (!width) process.exit(1)
}).catch(() => process.exit(1))"
if ! node -e "$draws_text"; then
  work=$(mktemp -d)
  mkdir -p "$work"/{lists/partial,cache/partial,root}
  apt=(apt-get -qq -o "Dir::State::Lists=$work/lists" -o "Dir::Cache=$work/cache" -o "Dir::Cache::Archives=$work/cache" -o Debug::NoLocking=true)
  "${apt[@]}" update
  "${apt[@]}" --yes --no-install-recommends --download-only install \
    libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 libdbus-1-3 libxcomposite1 libxdamage1 \
    libxext6 libxfixes3 libxrandr2 libxkbcommon0 libgbm1 libasound2 libfontconfig1 libfreetype6 fontconfig-config fonts-liberation
  for package in "$work"/cache/*.deb; do dpkg -x "$package" "$work/root"; done
  export LD_LIBRARY_PATH="$work/root/usr/lib/x86_64-linux-gnu:$work/root/lib/x86_64-linux-gnu"
  # Without any system font the browser draws no text at all, not even text in the page's own fonts.
  printf '<fontconfig><dir>/usr/share/fonts</dir><dir>%s</dir><cachedir>%s</cachedir></fontconfig>' "$work/root/usr/share/fonts" "$work/fontcache" > "$work/fonts.conf"
  export FONTCONFIG_FILE="$work/fonts.conf"
fi

pnpm build
