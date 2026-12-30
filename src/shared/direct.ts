export interface Person {
  id: string;
  name: string;
  color: number;
  role: string;
  /** Status. 없으면 빈 문자열 */
  status: string;
}
export interface DirectMessage {
  id: number;
  from: string;
  to: string;
  text: string;
  at: number;
}
export interface DirectHistory {
  messages: DirectMessage[];
  more: boolean;
}
