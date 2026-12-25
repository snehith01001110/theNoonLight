# thenoonlight.com

GitHub Pages publishes the repository root from `main`. The Mac page at
`/` and the iPhone page at `/iphone/` share their layout and interactive
examples. Both pages are readable without JavaScript.

## Updating the site

1. Edit `index.html` for the shared markup, Mac metadata and critical CSS.
   Update iPhone metadata in `tools/build-iphone.py`. The demo styles and
   behavior live in `eclipse/demos.css` and `eclipse/layout.js`. Bump the
   asset query strings in the HTML when changing these files.
2. Run `python3 -I tools/build-iphone.py` and commit both entry points.
3. Run `python3 -I tools/check-site.py`. Preview from the repository root
   with `python3 -m http.server 7070 --bind 127.0.0.1`. Test both routes,
   resizing, browser history, the demo and the mobile download dialog.

The site serves Space Grotesk and Inter locally. The Mac and iPhone share
images are `eclipse/mac.jpg` and `eclipse/iphone.jpg` at 1200 × 630.
The privacy page at `/privacy/` has its own stylesheet. Change its date
when updating its wording. The `atlas/` and `beta/` routes redirect to the
homepage. Keep the custom domain, robots file and sitemap at the root.

## Releases

Mac downloads follow the latest public
[Noon release](https://github.com/snehith01001110/noon-releases).
Verify the ZIP and checksum on each release. The iPhone link currently
downloads the source archive. Update the links, FAQ and application metadata
when iPhone distribution changes.

For a new Mac release, update the version and SHA-256 in
`tools/homebrew-noon/Casks/noon.rb`, then publish the tap, the public
repository [homebrew-noon](https://github.com/snehith01001110/homebrew-noon):
`git subtree split --prefix tools/homebrew-noon -b tap-split && git push
https://github.com/snehith01001110/homebrew-noon.git tap-split:main && git
branch -D tap-split`.

Check that the split is a fast-forward from the tap's current `main` before
pushing. If the tap has advanced independently, copy the same cask into a
temporary checkout of the tap and commit/push it on that history instead;
never force the generated subtree over independent tap commits. Verify that
the two cask files are identical and name the published ZIP's exact checksum.

Earlier projects that lived here (/universe, the old /beta map, /citizen, /paloma and the
hub page) were taken down on October 27, 2026. They're in the history: the
tag `archive/before-noon` is the last commit with all of them.
