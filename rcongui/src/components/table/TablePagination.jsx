import useAuroraPhone from "@/hooks/useAuroraPhone";
import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import {
  Box,
  Divider,
  IconButton,
  Stack,
  Select,
  MenuItem,
} from "@mui/material";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import KeyboardArrowLeftIcon from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardDoubleArrowLeftIcon from "@mui/icons-material/KeyboardDoubleArrowLeft";
import KeyboardDoubleArrowRightIcon from "@mui/icons-material/KeyboardDoubleArrowRight";
import { useTranslation } from "react-i18next";

const PAGE_SIZES = [50, 100, 150, 250, 500];

export const TablePagination = ({ table }) => {
  const { t, i18n } = useTranslation();

  const phone = useAuroraPhone();
  const total = table.getPageCount();
  const { pageSize, pageIndex } = table.getState().pagination;
  if (phone && total === 0) return null;
  const pageLabel = t("common.pagination.page", {
    current: pageIndex + 1,
    total: total.toLocaleString(i18n.resolvedLanguage),
  });
  const controls = (
    <>
      <IconButton
        aria-label={t("common.pagination.first")}
        onClick={() => table.firstPage()}
        disabled={!table.getCanPreviousPage()}
        size="small"
        sx={{ borderRadius: 0, p: 0.5 }}
      >
        <KeyboardDoubleArrowLeftIcon />
      </IconButton>
      <IconButton
        aria-label={t("common.pagination.previous")}
        onClick={() => table.previousPage()}
        disabled={!table.getCanPreviousPage()}
        size="small"
        sx={{ borderRadius: 0, p: 0.5 }}
      >
        <KeyboardArrowLeftIcon />
      </IconButton>
      <Box sx={{ textWrap: "nowrap", alignSelf: "center", mx: 0.5 }}>
        {phone ? (
          <span aria-label={pageLabel}>
            {pageIndex + 1} / {total}
          </span>
        ) : (
          pageLabel
        )}
      </Box>
      <IconButton
        aria-label={t("common.pagination.next")}
        onClick={() => table.nextPage()}
        disabled={!table.getCanNextPage()}
        size="small"
        sx={{ borderRadius: 0, p: 0.5 }}
      >
        <KeyboardArrowRightIcon />
      </IconButton>
      <IconButton
        aria-label={t("common.pagination.last")}
        onClick={() => table.lastPage()}
        disabled={!table.getCanNextPage()}
        size="small"
        sx={{ borderRadius: 0, p: 0.5 }}
      >
        <KeyboardDoubleArrowRightIcon />
      </IconButton>
    </>
  );
  if (phone) {
    return (
      <Stack gap={0.75} sx={{ width: "100%", minWidth: 0, p: 0.75 }}>
        {total > 1 && (
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{ "& button": { width: 44, height: 44 } }}
          >
            {controls}
          </Stack>
        )}
        <MobileSectionPicker
          label={t("common.pagination.pageSize")}
          value={pageSize}
          onSelect={(size) => table.setPageSize(size)}
          options={PAGE_SIZES.map((value) => ({
            value,
            label: t("common.pagination.show", { count: value }),
          }))}
        />
      </Stack>
    );
  }
  return (
    <Stack
      className="wardogs-table-pagination"
      direction={"row"}
      justifyContent={"end"}
      alignItems={"center"}
      gap={0.25}
    >
      {controls}
      <Divider orientation="vertical" flexItem />
      <Box sx={{ mx: 0.25 }}>
        <Select
          value={pageSize}
          onChange={(e) => table.setPageSize(e.target.value)}
          size="small"
          sx={{ borderRadius: 0 }}
          inputProps={{ "aria-label": t("common.pagination.pageSize") }}
        >
          {PAGE_SIZES.map((pageSize) => (
            <MenuItem key={pageSize} value={pageSize}>
              {t("common.pagination.show", { count: pageSize })}
            </MenuItem>
          ))}
        </Select>
      </Box>
    </Stack>
  );
};
