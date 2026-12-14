import { Box, ButtonGroup, Stack } from "@mui/material";

const TableAddons = ({ children }) => {
  return (
    <Box>
      <Stack direction="row" spacing={1} alignItems="center">
        <ButtonGroup
          style={{ marginLeft: 0 }}
          sx={{
            flexWrap: { xs: "wrap", md: "nowrap" },
            rowGap: 0.5,
            "& .MuiButton-root": {
              borderRadius: 0,
            },
          }}
          variant="outlined"
          size="small"
        >
          {children}
        </ButtonGroup>
      </Stack>
    </Box>
  );
};

export default TableAddons;
