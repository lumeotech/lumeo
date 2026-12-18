-- Copycat radar: the address of each Hub brand's X picture, so a launch is compared with it at 16 x 16 before it is
-- called a borrowed logo (src/server/radar/store.ts also adds it on first use; marks without it are read again).
alter table lumeo_radar_marks add column if not exists avatar text;
