$base = "https://github.com"
$repo1 = "b-inary/postflop-solver"
$repo2 = "b-inary/wasm-postflop"

git clone "$base/$repo1.git"
git clone "$base/$repo2.git"

cd wasm-postflop
wasm-pack build --target web --release
