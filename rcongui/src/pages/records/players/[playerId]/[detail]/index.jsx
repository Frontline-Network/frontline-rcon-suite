import MobileDisclosure from "@/components/shared/MobileDisclosure";
import { copy } from "@/features/player-evidence/copy";
import { Alert } from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { usePlayerNotes } from "@/features/player-evidence/usePlayerNotes";
import { useEffect, useState } from "react";
import {
  Typography,
  TextField,
  MenuItem,
  CardContent,
  Button,
  Box,
  InputAdornment,
  Divider,
  Stack,
} from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { useParams, useOutletContext, Form, useSearchParams, useFetcher } from 'react-router-dom';
import {
  DetailCard,
  ScrollableContent,
  ListItem,
  FilterSection,
} from '../styled';
import dayjs from 'dayjs';
import PlayerLogs from './logs';
import { isModerationAction, isPlayerMessage } from "@/utils/player-warnings.mjs";
import ProfileDetails from './profile-details';
import { useTranslation } from "react-i18next";

export default function PlayerDetailView() {
  const { t } = useTranslation();
  const { detail } = useParams();
  const { profile } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const notes = usePlayerNotes(profile.player_id, detail === 'comments');
  const noteFetcher = useFetcher();
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState('');
  const [filters, setFilters] = useState({
    sessions: { 
      search: '', 
      startDate: null, 
      endDate: null 
    },
    actions: { search: '', type: '' },
    messages: { search: '' },
    names: { search: '' },
    comments: { 
      search: '', 
      author: '', 
      startDate: null, 
      endDate: null 
    },
  });

  const formatDate = (dateString) => {
    return dayjs(dateString).format('lll');
  };

  const handleFilterChange = (tab, key, value) => {
    setFilters((prev) => ({ ...prev, [tab]: { ...prev[tab], [key]: value } }));
  };

  const handleSessionCountChange = (event) => {
    const value = event.target.value;
    if (value && value > 0) {
      setSearchParams(prev => {
        prev.set('num_sessions', value);
        return prev;
      });
    }
  };

  useEffect(() => {
    if (noteFetcher.state === 'idle' && noteFetcher.data?.ok) {
      setNewComment('');
      queryClient.invalidateQueries({ queryKey: notes.queryKey });
    }
  }, [noteFetcher.state, noteFetcher.data, queryClient]);
  const handleCommentSubmit = event => {
    event.preventDefault();
    noteFetcher.submit({ player_id: profile.player_id, comment: newComment }, {
      method: 'post', action: `/records/players/${encodeURIComponent(profile.player_id)}` });
  };

  const filterData = (data, tab) => {
    return data.filter((item) => {
      const searchLower = filters[tab].search.toLowerCase();
      switch (tab) {
        case 'sessions':
          const startDate = filters.sessions.startDate ? dayjs(filters.sessions.startDate) : null;
          const endDate = filters.sessions.endDate ? dayjs(filters.sessions.endDate) : null;
          const sessionStart = dayjs(item.start);
          const sessionEnd = item.end ? dayjs(item.end) : null;

          return (
            (!startDate || sessionStart.isAfter(startDate)) &&
            (!endDate || (sessionEnd && sessionEnd.isBefore(endDate))) &&
            (sessionStart.format('lll').toLowerCase().includes(searchLower) || 
             (sessionEnd && sessionEnd.format('lll').toLowerCase().includes(searchLower)))
          );
        case 'actions':
        case 'messages':
          return (
            (tab === 'messages'
              ? isPlayerMessage(item)
              : isModerationAction(item) && (!filters.actions.type || item.action_type === filters.actions.type)) &&
            [item.reason, item.by].some((value) => (value ?? '').toLowerCase().includes(searchLower))
          );
        case 'names':
          return item.name.toLowerCase().includes(searchLower);
        case 'comments':
          const commentStartDate = filters.comments.startDate ? dayjs(filters.comments.startDate) : null;
          const commentEndDate = filters.comments.endDate ? dayjs(filters.comments.endDate) : null;
          const commentDate = dayjs(item.creation_time);

          return (
            item.content.toLowerCase().includes(searchLower) &&
            item.by.includes(filters.comments.author) &&
            (!commentStartDate || commentDate.isAfter(commentStartDate)) &&
            (!commentEndDate || commentDate.isBefore(commentEndDate))
          );
        default:
          return true;
      }
    });
  };

  const renderContent = () => {
    switch (detail) {
      case 'sessions':
        return (
          <div>
            <MobileDisclosure
              active={
                Number(!!filters.sessions.startDate) +
                Number(!!filters.sessions.endDate)
              }
            >
              <FilterSection className="wardogs-profile-filters">
                <TextField
                  sx={{ maxWidth: "200px" }}
                  label={t("records.playerDetails.sessionCount")}
                  type="number"
                  value={searchParams.get("num_sessions") || "10"}
                  onChange={handleSessionCountChange}
                  size="small"
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        {t("records.playerDetails.sessions")}
                      </InputAdornment>
                    ),
                  }}
                  inputProps={{
                    min: 1,
                    max: 1000,
                  }}
                />
                <Box className="date-inputs">
                  <DateTimePicker
                    label={t("records.playerDetails.startDate")}
                    value={filters.sessions.startDate}
                    format="lll"
                    onChange={(newValue) =>
                      handleFilterChange("sessions", "startDate", newValue)
                    }
                    slotProps={{ textField: { size: "small" } }}
                  />
                  <DateTimePicker
                    label={t("records.playerDetails.endDate")}
                    value={filters.sessions.endDate}
                    format="lll"
                    onChange={(newValue) =>
                      handleFilterChange("sessions", "endDate", newValue)
                    }
                    slotProps={{ textField: { size: "small" } }}
                  />
                </Box>
              </FilterSection>
            </MobileDisclosure>
            <Stack direction="row" justifyContent="space-between" sx={{ p: 2 }}>
              <Typography variant="body2">{t("records.playerDetails.totalSessions")}: {filterData(profile.sessions, 'sessions').length}</Typography>
              <Typography variant="body2">
                {t("records.playerDetails.totalPlaytime")}: {filterData(profile.sessions, 'sessions').reduce((acc, session) =>
                  acc + (session.end === null ? 0 : dayjs(session.end).diff(dayjs(session.start), 'minutes')), 0)
                } {t("records.playerDetails.minutes")}
              </Typography>
            </Stack>
            <Divider />
            <ScrollableContent className="wardogs-profile-scroll">
              {filterData(profile.sessions, 'sessions').map((session, index) => (
                <ListItem sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', justifyContent: 'space-between' }} key={index}>
                  <Typography variant="body2">{t("records.playerDetails.start")}: {formatDate(session.start)}</Typography>
                  <Typography variant="body2">
                    {t("records.playerDetails.duration")}: {session.end === null ? t("common.unknown") : `${dayjs(session.end).diff(dayjs(session.start), "minutes")} ${t("records.playerDetails.minutes")}`}
                  </Typography>
                  <Typography variant="body2">{t("records.playerDetails.end")}: {session.end === null ? t("common.unknown") : formatDate(session.end)}</Typography>
                </ListItem>
              ))}
            </ScrollableContent>
          </div>
        );

      case 'actions':
      case 'messages': {
        const messagesOnly = detail === 'messages';
        const entries = filterData(profile.received_actions ?? [], detail);
        return (
          <div>
            <FilterSection className="wardogs-profile-filters">
              <TextField
                label={t(messagesOnly ? "common.search" : "records.playerDetails.searchActions")}
                value={filters[detail].search}
                onChange={(e) => handleFilterChange(detail, 'search', e.target.value)}
                size="small"
              />
              {!messagesOnly && <TextField
                select
                label={t("records.playerDetails.actionType")}
                value={filters.actions.type}
                onChange={(e) => handleFilterChange('actions', 'type', e.target.value)}
                size="small"
              >
                <MenuItem value="">{t("common.all")}</MenuItem>
                <MenuItem value="TEMPBAN">{t("actions.types.TEMPBAN")}</MenuItem>
                <MenuItem value="PERMABAN">{t("actions.types.PERMABAN")}</MenuItem>
                <MenuItem value="PUNISH">{t("actions.types.PUNISH")}</MenuItem>
                <MenuItem value="KICK">{t("actions.types.KICK")}</MenuItem>
                <MenuItem value="MESSAGE">{t("actions.types.MESSAGE")}</MenuItem>
              </TextField>}
            </FilterSection>
            <ScrollableContent className="wardogs-profile-scroll">
              {entries.length === 0 && (
                <Typography>{t(filters[detail].search || (!messagesOnly && filters.actions.type)
                  ? "common.noResults" : messagesOnly ? "playerDrawer.noMessages" : "sharedOperations.cleanRecord")}</Typography>
              )}
              {entries.map((action, index) => (
                <ListItem key={index}>
                  <Typography variant="subtitle1">
                    {t(`actions.types.${action.action_type}`, { defaultValue: action.action_type })}
                  </Typography>
                  <Typography>{!messagesOnly && `${t("records.playerDetails.reason")}: `}{action.reason}</Typography>
                  <Typography>{t("records.playerDetails.by")}: {action.by}</Typography>
                  <Typography>{t("records.playerDetails.time")}: {formatDate(action.time)}</Typography>
                </ListItem>
              ))}
            </ScrollableContent>
          </div>
        );

      }

      case 'names':
        return (
          <div>
            <FilterSection className="wardogs-profile-filters">
              <TextField
                label={t("records.playerDetails.searchNames")}
                value={filters.names.search}
                onChange={(e) => handleFilterChange('names', 'search', e.target.value)}
                size="small"
                fullWidth
              />
            </FilterSection>
            <ScrollableContent className="wardogs-profile-scroll">
              {filterData(profile.names, 'names').map((name, index) => (
                <ListItem key={index}>
                  <Typography variant="subtitle1">{name.name}</Typography>
                  <Typography>{t("records.playerDetails.lastSeen")}: {formatDate(name.last_seen)}</Typography>
                </ListItem>
              ))}
            </ScrollableContent>
          </div>
        );

      case 'comments':
        return (
          <div>
            {notes.canWrite && <Form onSubmit={handleCommentSubmit}>
              <FilterSection className="wardogs-profile-filters">
                <TextField
                  label={t("records.playerDetails.newComment")}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  size="small"
                  fullWidth
                  multiline
                  rows={2}
                />
                <Button type="submit" variant="contained" disabled={!newComment.trim() || noteFetcher.state !== 'idle'}>
                  {t("records.playerDetails.addComment")}
                </Button>
              </FilterSection>
            </Form>}
            {noteFetcher.data?.ok === false && <Alert severity="error">{t('errors.commentSaveFailed')}</Alert>}
            {!notes.canRead && <Alert severity="info">{copy('Spielernotizen sind mit deinen Berechtigungen nicht verfügbar.')}</Alert>}
            {notes.error && <Alert severity="error">{notes.error.message}</Alert>}
            <FilterSection className="wardogs-profile-filters">
              <TextField
                label={t("records.playerDetails.searchComments")}
                value={filters.comments.search}
                onChange={(e) => handleFilterChange('comments', 'search', e.target.value)}
                size="small"
              />
              <TextField
                label={t("records.playerDetails.author")}
                value={filters.comments.author}
                onChange={(e) => handleFilterChange('comments', 'author', e.target.value)}
                size="small"
              />
              <Box className="date-inputs">
                <DateTimePicker
                  label={t("records.playerDetails.startDate")}
                  value={filters.comments.startDate}
                  onChange={(newValue) => handleFilterChange('comments', 'startDate', newValue)}
                  slotProps={{ textField: { size: 'small' } }}
                />
                <DateTimePicker
                  label={t("records.playerDetails.endDate")}
                  value={filters.comments.endDate}
                  onChange={(newValue) => handleFilterChange('comments', 'endDate', newValue)}
                  slotProps={{ textField: { size: 'small' } }}
                />
              </Box>
            </FilterSection>
            <ScrollableContent className="wardogs-profile-scroll">
              {filterData(notes.data, 'comments').map((comment, index) => (
                <ListItem key={index}>
                  <Typography>{comment.content}</Typography>
                  <Typography>{t("records.playerDetails.by")}: {comment.by}</Typography>
                  <Typography>{t("records.playerDetails.time")}: {formatDate(comment.creation_time)}</Typography>
                </ListItem>
              ))}
            </ScrollableContent>
          </div>
        );

      case 'logs':
        return <PlayerLogs />;

      default:
        return <ProfileDetails />;
    }
  };

  return (
    <DetailCard className="wardogs-profile-detail" elevation={0} variant="outlined">
      <CardContent>
        {renderContent()}
      </CardContent>
    </DetailCard>
  );
}
