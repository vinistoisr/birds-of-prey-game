# tools/grid.sh prefix out : 3x3 contact sheet of one play test
cd "$(dirname "$0")/.." ; p=$1; ffmpeg -v error -y -i $p-1fly.jpg -i $p-2focus.jpg -i $p-3dive.jpg -i $p-4slow.jpg -i $p-5hit.jpg -i $p-6carry.jpg -i $p-7r1.jpg -i $p-8r2.jpg -i $p-9r3.jpg -filter_complex "[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[6][7][8]hstack=3[c];[a][b][c]vstack=3,scale=${3:-1920}:-1" -update 1 -q:v 3 $2
