#!/bin/zsh
# 22 dec: Xcode Cloud (25 u/mnd gratis in het Developer Program) i.p.v. GitHub macOS-minuten. Zet de Capacitor-plugins (SPM) klaar.
set -e
cd "$CI_PRIMARY_REPOSITORY_PATH/iphone"
command -v node >/dev/null || HOMEBREW_NO_AUTO_UPDATE=1 brew install node@22 && export PATH="$(brew --prefix node@22)/bin:$PATH"
npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
npx cap sync ios
