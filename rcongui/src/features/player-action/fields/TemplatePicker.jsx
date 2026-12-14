import { useId, useState } from "react";
import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  MenuItem,
  Select,
  Stack,
  alpha,
  useMediaQuery,
} from "@mui/material";
import {
  ArticleOutlined,
  ArrowBackIosNew,
  CheckCircle,
  ChevronRight,
  RadioButtonUnchecked,
} from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import { SearchInput } from "@/components/shared/SearchInput";
import AuroraMapHeader, {
  mobileGutters,
  mobilePrimary,
  mobileSearch,
} from "@/components/shared/AuroraMapHeader";
import { useVisibleViewport } from "../useVisibleViewport";

function TemplateDialog({
  reasonTitle,
  label,
  heading,
  templates,
  value,
  onApply,
  onClose,
  loading,
  error,
}) {
  const { t } = useTranslation();
  const id = useId();
  const viewport = useVisibleViewport(true);
  const [search, setSearch] = useState("");
  const [choice, setChoice] = useState(value);
  const query = search.trim().toLocaleLowerCase();
  const visible = templates.filter(({ title, content }) =>
    [title, content].some((str) => str.toLocaleLowerCase().includes(query))
  );
  const selected = visible.find((item) => item.id === choice);
  return (
    <Dialog
      open
      fullScreen
      aria-labelledby={id}
      onClose={onClose}
      style={viewport}
      PaperProps={{
        sx: {
          "&&&": { p: 0 },
          bgcolor: "background.default",
          backgroundImage: "none",
          overflow: "hidden",
        },
      }}
    >
      <Box sx={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain" }}>
        <AuroraMapHeader
          title={t(reasonTitle || "mobileLive.templates")}
          id={id}
        >
          <ButtonBase
            type="button"
            onClick={onClose}
            aria-label={t("common.back")}
            sx={{
              justifyContent: "start",
              minHeight: 44,
              maxWidth: "100%",
              gap: 2,
              fontSize: 19,
              fontWeight: 600,
              textShadow: "inherit",
            }}
          >
            <ArrowBackIosNew fontSize="small" />
            <Box
              component="span"
              sx={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {heading || label}
            </Box>
          </ButtonBase>
        </AuroraMapHeader>
        <Box sx={mobileGutters}>
          <SearchInput
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
            placeholder={t(
              reasonTitle ? "mobileLive.findReason" : "mobileLive.findTemplate"
            )}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={search ? () => setSearch("") : undefined}
            sx={mobileSearch}
          />
          <Stack role="group" aria-label={label} sx={{ mt: 2 }}>
            {visible.map((item) => {
              const active = selected === item;
              return (
                <ButtonBase
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setChoice(item.id)}
                  sx={(theme) => ({
                    p: 1.5,
                    gap: 1.5,
                    minHeight: 68,
                    textAlign: "left",
                    justifyContent: "space-between",
                    borderBottom: "1px solid",
                    borderColor: active
                      ? "transparent"
                      : alpha(theme.palette.text.primary, 0.21),
                    ...(active && {
                      boxShadow: `inset 0 0 0 1px ${alpha(
                        theme.palette.primary.main,
                        0.7
                      )}`,
                    }),
                    "&:has(+ [aria-pressed=true])": {
                      borderBottomColor: "transparent",
                    },
                    borderRadius: active ? "12px" : 0,
                    bgcolor: active
                      ? alpha(theme.palette.primary.main, 0.18)
                      : "transparent",
                    "&:focus-visible": {
                      outline: `2px solid ${theme.palette.primary.main}`,
                    },
                  })}
                >
                  <Box
                    component="span"
                    sx={{ overflowWrap: "anywhere", minWidth: 0 }}
                  >
                    <Box
                      component="span"
                      sx={{
                        display: "block",
                        fontSize: 18,
                        fontWeight: 650,
                        lineHeight: 1.3,
                        mb: 0.4,
                      }}
                    >
                      {item.title}
                    </Box>
                    <Box
                      component="span"
                      sx={{
                        fontSize: 15,
                        lineHeight: 1.35,
                        whiteSpace: "pre-line",
                        color: "text.secondary",
                        ...(!active && {
                          display: "-webkit-box",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: 3,
                          overflow: "hidden",
                        }),
                      }}
                    >
                      {item.content}
                    </Box>
                  </Box>
                  {active ? (
                    <CheckCircle color="primary" />
                  ) : (
                    <RadioButtonUnchecked />
                  )}
                </ButtonBase>
              );
            })}
          </Stack>
          {!visible.length && (
            <Box role="status" sx={{ textAlign: "center", py: 3 }}>
              {t(
                loading
                  ? "common.loading"
                  : error
                  ? "errors.requestFailed"
                  : query
                  ? "common.noResults"
                  : "mobileLive.noTemplates"
              )}
            </Box>
          )}
        </Box>
      </Box>
      <Stack
        sx={{
          ...mobileGutters,
          py: 2,
          pb: "calc(16px + env(safe-area-inset-bottom))",
          gap: 1.5,
          borderTop: "1px solid",
          borderColor: "divider",
          "@media (max-height: 480px)": {
            pt: 0.5,
            pb: "calc(4px + env(safe-area-inset-bottom))",
            "& small": { display: "none" },
          },
        }}
      >
        <Box
          component="small"
          sx={{ fontSize: 14, color: "text.secondary", lineHeight: 1.4 }}
        >
          {t(reasonTitle ? "mobileLive.draftReason" : "mobileLive.editHint")}
        </Box>
        <Button
          type="button"
          variant="contained"
          disabled={!selected}
          onClick={() => onApply(selected)}
          sx={mobilePrimary}
        >
          {t(reasonTitle ? "mobileLive.useReason" : "mobileLive.apply")}
        </Button>
      </Stack>
    </Dialog>
  );
}

export function TemplatePicker({
  id,
  label,
  heading,
  templates,
  onChange,
  ...status
}) {
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));
  const [open, setOpen] = useState(false);
  const [chosenId, setChosenId] = useState(null);
  const chosen = templates.find((item) => item.id === chosenId);
  const apply = (item) => {
    setOpen(false);
    setChosenId(item?.id ?? null);
    if (item) onChange(item.content);
  };
  if (compact || open) {
    return (
      <>
        <Button
          id={id}
          type="button"
          aria-label={label}
          aria-haspopup="dialog"
          startIcon={<ArticleOutlined />}
          endIcon={<ChevronRight />}
          fullWidth
          variant="outlined"
          onClick={() => setOpen(true)}
          sx={{
            "&&": {
              minHeight: 66,
              fontSize: 17,
              borderRadius: "11px !important",
            },
            justifyContent: "flex-start",
            gap: 0.75,
            textAlign: "left",
            overflowWrap: "anywhere",
            bgcolor: chosen ? "action.selected" : "action.hover",
            "& .MuiButton-startIcon": {
              p: 1,
              bgcolor: "action.selected",
              borderRadius: "10px",
            },
            "& .MuiButton-endIcon": { ml: "auto" },
          }}
        >
          {chosen ? (
            <Box
              component="span"
              sx={{ color: "text.primary", fontWeight: 700 }}
            >
              {chosen.title}
              <Box
                component="span"
                sx={{
                  display: "block",
                  color: "text.secondary",
                  fontWeight: 400,
                  fontSize: 14,
                }}
              >
                {label}
              </Box>
            </Box>
          ) : (
            label
          )}
        </Button>
        {open && (
          <TemplateDialog
            {...status}
            label={label}
            heading={heading}
            templates={templates}
            value={chosenId}
            onApply={apply}
            onClose={() => setOpen(false)}
          />
        )}
      </>
    );
  }
  return (
    <Select
      id={id}
      value={chosen?.id ?? ""}
      fullWidth
      displayEmpty
      inputProps={{ "aria-label": label }}
      onChange={(event) =>
        apply(templates.find((item) => item.id === event.target.value))
      }
    >
      <MenuItem value="">
        <em>{label}</em>
      </MenuItem>
      {templates.map((item) => (
        <MenuItem key={item.id} value={item.id}>
          {item.title}
        </MenuItem>
      ))}
    </Select>
  );
}
