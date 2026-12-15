import { Avatar } from "@mui/material";
import Check from "@mui/icons-material/Check";

const colors = [
  "#77502b",
  "#384861",
  "#51592f",
  "#694957",
  "#33585d",
  "#664630",
];

export default function PlayerInitials({ player, large, selected, src }) {
  const name = player.name?.trim() || "?";
  const parts = name.split(/[\s_-]+/).filter(Boolean);
  const initials =
    parts.length > 1
      ? parts.slice(0, 2).map((part) => Array.from(part)[0])
      : Array.from(name).slice(0, 2);
  const hash = Array.from(String(player.player_id)).reduce(
    (acc, c) => acc + c.codePointAt(0),
    0
  );
  const size = large ? 68 : 42;
  return (
    <Avatar
      src={selected ? undefined : src}
      aria-hidden
      sx={{
        width: size,
        height: size,
        fontSize: large ? 26 : 16,
        color: "#fff",
        bgcolor: selected ? "primary.dark" : colors[hash % colors.length],
        border: "1px solid",
        borderColor: selected ? "primary.main" : "#ffffff30",
        backgroundImage: "linear-gradient(135deg,#ffffff18,transparent)",
      }}
    >
      {selected && !large ? <Check /> : initials.join("").toLocaleUpperCase()}
    </Avatar>
  );
}
