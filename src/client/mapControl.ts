/** 화면의 버튼과 맵(WorldScene) 사이의 통로 */
export class MapControl {
  zoom: (direction: 1 | -1) => void = () => {};
  walkTo: (x: number, y: number) => void = () => {};
}
