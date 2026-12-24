create table lessons(id int primary key, title text not null);
create table conversations(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid(), lesson_id int references lessons, title text, created_at timestamptz default now());
create table messages(id bigint generated always as identity primary key, user_id uuid not null default auth.uid(), conversation_id uuid not null references conversations on delete cascade, role text, content text, created_at timestamptz default now());
create table notebooks(user_id uuid primary key default auth.uid(), note text, drawing text);
create table attempts(id bigint generated always as identity primary key, user_id uuid not null, lesson_id int, question text, correct boolean, unique(user_id,lesson_id,question));
create table api_calls(user_id uuid not null, at timestamptz default now());

alter table lessons enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
alter table notebooks enable row level security;
alter table attempts enable row level security;
alter table api_calls enable row level security;
grant select on lessons to authenticated;
grant select,insert,update,delete on conversations,messages,notebooks to authenticated;
grant select,delete on attempts to authenticated;
grant all on lessons,attempts,api_calls to service_role;
create policy read_lessons on lessons for select to authenticated using (true);
create policy own on conversations to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy own on messages to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid() and exists(select 1 from conversations c where c.id=conversation_id and c.user_id=auth.uid()));
create policy own on notebooks to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy own_read on attempts for select to authenticated using (user_id=auth.uid());
create policy own_delete on attempts for delete to authenticated using (user_id=auth.uid());
insert into lessons(id,title) values
(1,'Đơn thức'),
(2,'Đa thức'),
(4,'Phép nhân đa thức'),
(6,'Hiệu hai bình phương. Bình phương của một tổng hay một hiệu'),
(7,'Lập phương của một tổng. Lập phương của một hiệu'),
(8,'Tổng và hiệu hai lập phương'),
(10,'Tứ giác'),
(11,'Hình thang cân'),
(13,'Hình chữ nhật'),
(16,'Đường trung bình của tam giác'),
(19,'Biểu diễn dữ liệu bằng bảng, biểu đồ'),
(20,'Phân tích số liệu thống kê dựa vào biểu đồ'),
(21,'Phân thức đại số'),
(22,'Tính chất cơ bản của phân thức đại số'),
(23,'Phép cộng và phép trừ phân thức đại số'),
(24,'Phép nhân và phép chia phân thức đại số'),
(25,'Phương trình bậc nhất một ẩn'),
(26,'Giải bài toán bằng cách lập phương trình'),
(27,'Khái niệm hàm số và đồ thị của hàm số'),
(28,'Hàm số bậc nhất và đồ thị của hàm số bậc nhất'),
(29,'Hệ số góc của đường thẳng'),
(31,'Cách tính xác suất của biến cố bằng tỉ số'),
(33,'Hai tam giác đồng dạng'),
(35,'Định lí Pythagore và ứng dụng');
