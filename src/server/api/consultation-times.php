<?php
declare(strict_types=1);

return array_map(
    static fn(int $hour): string => sprintf('%02d:00～%02d:00', $hour, $hour + 1),
    range(10, 18),
);
