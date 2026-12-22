// bites：幾口吃完一份。keepBelow：這條線以下是碗，不會被咬掉（座標是 SVG 的 200×200）。
export const FOODS = [
  { id: 'bao',    name: '小籠包', unit: '顆', bites: 2,  crumbs: ['#FFF3DC', '#EBCFA0', '#DDB982'] },
  { id: 'hotdog', name: '熱狗堡', unit: '份', bites: 5,  crumbs: ['#C23A22', '#F2B25C', '#FFD23F'] },
  { id: 'burger', name: '漢堡',   unit: '個', bites: 8,  crumbs: ['#EFA94F', '#6FAE3C', '#6B3420', '#FFC42E'] },
  { id: 'rice',   name: '滷肉飯', unit: '碗', bites: 12, crumbs: ['#FFF8EA', '#7A3A1D', '#FFC42E'], keepBelow: 96 },
];

export async function loadFoodImages() {
  await Promise.all(FOODS.map(async (f) => {
    const img = new Image(400, 400);
    img.src = `assets/food/${f.id}.svg`;
    await img.decode();
    // 先轉成點陣，Safari 每格重畫 SVG 很慢
    const c = document.createElement('canvas');
    c.width = c.height = 400;
    c.getContext('2d').drawImage(img, 0, 0, 400, 400);
    f.img = c;
  }));
}
