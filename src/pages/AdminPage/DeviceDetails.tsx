// The device's name on the admin page, editable in place.

import { KeyboardEvent, useEffect, useState } from 'react';
import type { Device } from '../../storage/devices';

/**
 * The device's name, editable in place to fix a typo. A change is saved when
 * you press Enter or leave the box; Escape puts it back. An empty name isn't
 * saved.
 */
export const DeviceDetails = (props: {
  device: Device;
  onSave: (name: string) => void;
  onInvalid: (message: string) => void;
}) => {
  const { device } = props;
  const [name, setName] = useState(device.name);

  // Show the saved name again whenever it changes.
  useEffect(() => setName(device.name), [device.name]);

  const commit = () => {
    const newName = name.trim();
    if (!newName) {
      setName(device.name);
      props.onInvalid('The device name can’t be empty.');
      return;
    }
    setName(newName);
    if (newName !== device.name) props.onSave(newName);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      setName(device.name);
      // Put the old value back before leaving the box, so nothing is saved.
      const box = event.currentTarget;
      setTimeout(() => box.blur());
    }
  };

  return (
    <div className="deviceDetails">
      <label htmlFor="deviceName">Device Name:</label>
      <input
        id="deviceName"
        className="fieldInput deviceInput"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
    </div>
  );
};
