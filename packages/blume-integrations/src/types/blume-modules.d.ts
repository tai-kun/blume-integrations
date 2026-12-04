declare module "blume:data" {
  import type { BlumeData } from "blume";

  /**
   * Blume がビルド時に生成する、サイト全体のデータです。
   */
  const data: BlumeData;
  export default data;
}
