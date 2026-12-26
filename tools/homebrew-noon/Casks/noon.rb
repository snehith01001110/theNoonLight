cask "noon" do
  version "0.8.0"
  sha256 "aa4cfc3c79e07b9cfcc3e414ae6d2661cf9d7bf520ffa0e7150881a11ed77688"

  url "https://github.com/snehith01001110/noon-releases/releases/download/v#{version}/Noon.zip"
  name "Noon"
  desc "Run coding agents side by side on a live map of your code"
  homepage "https://thenoonlight.com/"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on arch: :arm64
  depends_on macos: :golden_gate

  app "Noon.app"
end
