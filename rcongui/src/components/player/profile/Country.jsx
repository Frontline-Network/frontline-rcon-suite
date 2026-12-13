import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { allowed } from '@/features/player-language/api';
import { Avatar, Chip } from "@mui/material";
import PublicIcon from "@mui/icons-material/Public";
import React from "react";
import { useEditAccountModal } from "@/hooks/useEditAccountModal";
import { CountryFlag } from "@/components/shared/CountryFlag";

function CountryChip({ country, playerId, currentAccountData }) {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const canEdit = allowed(permissions, 'can_edit_player_account');
  const { modal, openModal } = useEditAccountModal(
    playerId,
    currentAccountData
  );

  return (
    <>
      {country && country !== "private" ? (
        <Chip
          avatar={
            <Avatar sx={{ bgcolor: "transparent" }}>
              <CountryFlag country={country} />
            </Avatar>
          }
          label={country}
          variant="outlined"
          size="small"
          onClick={canEdit ? openModal : undefined}
        />
      ) : (
        <Chip
          icon={<PublicIcon />}
          label={t('playerDrawer.summary.unset')}
          variant="outlined"
          size="small"
          onClick={canEdit ? openModal : undefined}
        />
      )}
      {modal}
    </>
  );
}

export default CountryChip;
