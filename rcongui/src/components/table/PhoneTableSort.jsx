import {
  ArrowDownwardRounded,
  ArrowUpwardRounded,
  SortRounded,
} from "@mui/icons-material";
import { IconButton, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import MobileSectionPicker from "@/components/shared/MobileSectionPicker";

export default function PhoneTableSort({ table, compact = false }) {
  const { t } = useTranslation();
  const current = table.getState().sorting[0];
  const options = new Map();
  for (const column of table.getAllLeafColumns()) {
    const label = column.columnDef.header?.sortLabel;
    if (!column.getCanSort() || typeof label !== "string") continue;
    // The full and compact player columns can share a label and sort key.
    if (!options.has(label) || column.id === current?.id) {
      options.set(label, { value: column.id, label });
    }
  }
  if (!options.size) return null;
  const sortBy = (id, desc) => {
    if (id) table.getColumn(id).toggleSorting(desc, false);
    else table.setSorting([]);
    if (table.options.getPaginationRowModel) table.setPageIndex(0);
  };
  return (
    <Stack direction="row" alignItems="center" gap={0.75} sx={{ minWidth: 0 }}>
      <MobileSectionPicker
        label={t("stats.liveSessions.sorting")}
        icon={<SortRounded />}
        compact={compact && !current}
        value={current?.id ?? ""}
        sx={compact && !current ? undefined : { minWidth: 0, flex: 1 }}
        options={[
          { value: "", label: t("mobileLive.unsorted") },
          ...options.values(),
        ]}
        onSelect={(id) => sortBy(id)}
      />
      {current && (
        <IconButton
          aria-label={
            t("stats.liveGame.toggleSortDirection") +
            " · " +
            t(current.desc ? "mobileLive.descending" : "mobileLive.ascending")
          }
          onClick={() => sortBy(current.id, !current.desc)}
          sx={{
            width: 48,
            height: 48,
            color: "primary.main",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: "12px",
          }}
        >
          {current.desc ? <ArrowDownwardRounded /> : <ArrowUpwardRounded />}
        </IconButton>
      )}
    </Stack>
  );
}
