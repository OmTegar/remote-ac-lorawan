exports.up = (pgm) => {
  pgm.createTable('users', {
    id: 'id',
    name: { type: 'varchar(120)', notNull: true },
    username: { type: 'varchar(60)', notNull: true, unique: true },
    email: { type: 'varchar(160)', notNull: true, unique: true },
    password_hash: { type: 'text', notNull: true },
    usertype: { type: 'varchar(20)', notNull: true, check: "usertype IN ('admin', 'user')" },
    is_active: { type: 'boolean', notNull: true, default: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') }
  });

  pgm.createTable('rooms', {
    id: 'id',
    code: { type: 'varchar(40)', notNull: true, unique: true },
    name: { type: 'varchar(120)', notNull: true },
    floor_or_location: { type: 'varchar(120)' },
    room_temp: { type: 'numeric(5,2)', check: 'room_temp BETWEEN -20 AND 80' },
    ac_temp: { type: 'numeric(4,2)', check: 'ac_temp BETWEEN 16 AND 30' },
    projector_status: { type: 'varchar(20)', notNull: true, default: 'OFF', check: "projector_status IN ('ON', 'OFF', 'STANDBY', 'WARMING_UP', 'COOLING_DOWN', 'ERROR')" },
    last_telemetry_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') }
  });

  pgm.createTable('device_types', {
    id: 'id',
    category: { type: 'varchar(20)', notNull: true, check: "category IN ('AC', 'PROJECTOR')" },
    type_name: { type: 'varchar(100)', notNull: true },
    brand_model: { type: 'varchar(120)' },
    capabilities: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') }
  });
  pgm.addConstraint('device_types', 'device_types_category_name_model_key', {
    unique: ['category', 'type_name', 'brand_model']
  });

  pgm.createTable('remotes', {
    id: 'id',
    room_id: { type: 'integer', notNull: true, references: 'rooms', onDelete: 'CASCADE' },
    device_type_id: { type: 'integer', notNull: true, references: 'device_types', onDelete: 'RESTRICT' },
    remote_category: { type: 'varchar(20)', notNull: true, check: "remote_category IN ('AC', 'PROJECTOR')" },
    label: { type: 'varchar(120)', notNull: true },
    is_active: { type: 'boolean', notNull: true, default: true },
    state: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    created_by: { type: 'integer', references: 'users', onDelete: 'SET NULL' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') }
  });
  pgm.createIndex('remotes', ['room_id', 'remote_category']);
  pgm.createIndex('remotes', ['device_type_id']);
  pgm.createIndex('remotes', ['room_id', 'remote_category'], { unique: true, where: 'is_active = true', name: 'remotes_one_active_per_room_category' });

  pgm.createTable('control_logs', {
    id: 'id',
    room_id: { type: 'integer', notNull: true, references: 'rooms', onDelete: 'CASCADE' },
    remote_id: { type: 'integer', references: 'remotes', onDelete: 'SET NULL' },
    user_id: { type: 'integer', references: 'users', onDelete: 'SET NULL' },
    action: { type: 'varchar(60)', notNull: true },
    payload: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') }
  });
  pgm.createIndex('control_logs', ['room_id', { name: 'created_at', sort: 'DESC' }]);
  pgm.createIndex('control_logs', ['remote_id', { name: 'created_at', sort: 'DESC' }]);

  pgm.createTable('telemetry_logs', {
    id: { type: 'bigserial', primaryKey: true },
    room_id: { type: 'integer', notNull: true, references: 'rooms', onDelete: 'CASCADE' },
    room_temp: { type: 'numeric(5,2)' },
    ac_temp: { type: 'numeric(4,2)' },
    projector_status: { type: 'varchar(20)' },
    recorded_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') }
  });
  pgm.createIndex('telemetry_logs', ['room_id', { name: 'recorded_at', sort: 'DESC' }]);

  pgm.createTable('session', {
    sid: { type: 'varchar(255)', primaryKey: true },
    sess: { type: 'json', notNull: true },
    expire: { type: 'timestamptz', notNull: true }
  });
  pgm.createIndex('session', ['expire']);

  pgm.sql(`
    CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
    BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER rooms_updated_at BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER device_types_updated_at BEFORE UPDATE ON device_types FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER remotes_updated_at BEFORE UPDATE ON remotes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  `);
};

exports.down = (pgm) => {
  pgm.sql('DROP FUNCTION IF EXISTS set_updated_at() CASCADE');
  pgm.dropTable('session');
  pgm.dropTable('telemetry_logs');
  pgm.dropTable('control_logs');
  pgm.dropTable('remotes');
  pgm.dropTable('device_types');
  pgm.dropTable('rooms');
  pgm.dropTable('users');
};
