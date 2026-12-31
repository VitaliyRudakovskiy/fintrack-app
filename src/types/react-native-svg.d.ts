import 'react-native-svg/lib/typescript/elements/Svg';

// phosphor-react-native отдаёт исходники .tsx, и tsc проверяет их вместе с нашим кодом:
// там Svg получает className, которого нет в типах react-native-svg.
declare module 'react-native-svg/lib/typescript/elements/Svg' {
  interface SvgProps {
    className?: string;
  }
}
