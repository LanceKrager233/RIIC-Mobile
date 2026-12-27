import { useEndfieldLanguage } from "@ef/i18n/client";

export function useCopy() {
  const { locale } = useEndfieldLanguage();
  return (cn: string, tw: string, en: string) => locale === "en" ? en : locale === "zh-TW" ? tw : cn;
}
