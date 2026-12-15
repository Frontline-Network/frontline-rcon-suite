import { useTranslation } from "react-i18next";
import { FormHelperText } from "@mui/material";
import { TextSnippetOutlined } from "@mui/icons-material";
import MobileSectionPicker from "./MobileSectionPicker";

export default function PhoneTemplatePicker({
  templates,
  onSelect,
  label,
  hint,
  onReset,
}) {
  const { t } = useTranslation();
  if (!templates.length) return null;
  return (
    <>
      <MobileSectionPicker
        searchable
        label={label}
        icon={<TextSnippetOutlined />}
        options={[
          ...(onReset ? [{ value: null, label: t("common.reset") }] : []),
          ...templates.map((item) => ({
            value: item.id,
            label: item.title,
            description: item.content,
            search: "#" + item.id,
          })),
        ]}
        onSelect={(id) =>
          id === null
            ? onReset()
            : onSelect(templates.find((item) => item.id === id))
        }
      />
      {hint && <FormHelperText>{hint}</FormHelperText>}
    </>
  );
}
