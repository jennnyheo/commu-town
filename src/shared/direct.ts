export interface Person {
  id: string;
  name: string;
  color: number;
  role: string;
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
