// Порядок списка виден пользователю при выборе значка.
import { AirplaneTiltIcon } from 'phosphor-react-native/src/icons/AirplaneTilt';
import { ArrowUUpLeftIcon } from 'phosphor-react-native/src/icons/ArrowUUpLeft';
import { BabyIcon } from 'phosphor-react-native/src/icons/Baby';
import { BarbellIcon } from 'phosphor-react-native/src/icons/Barbell';
import { BookOpenIcon } from 'phosphor-react-native/src/icons/BookOpen';
import { BriefcaseIcon } from 'phosphor-react-native/src/icons/Briefcase';
import { CoffeeIcon } from 'phosphor-react-native/src/icons/Coffee';
import { DeviceMobileIcon } from 'phosphor-react-native/src/icons/DeviceMobile';
import { DotsThreeOutlineIcon } from 'phosphor-react-native/src/icons/DotsThreeOutline';
import { FilmSlateIcon } from 'phosphor-react-native/src/icons/FilmSlate';
import { FirstAidKitIcon } from 'phosphor-react-native/src/icons/FirstAidKit';
import { GameControllerIcon } from 'phosphor-react-native/src/icons/GameController';
import { GasPumpIcon } from 'phosphor-react-native/src/icons/GasPump';
import { GiftIcon } from 'phosphor-react-native/src/icons/Gift';
import { HouseLineIcon } from 'phosphor-react-native/src/icons/HouseLine';
import { LaptopIcon } from 'phosphor-react-native/src/icons/Laptop';
import { PawPrintIcon } from 'phosphor-react-native/src/icons/PawPrint';
import { ScissorsIcon } from 'phosphor-react-native/src/icons/Scissors';
import { ShoppingCartIcon } from 'phosphor-react-native/src/icons/ShoppingCart';
import { TShirtIcon } from 'phosphor-react-native/src/icons/TShirt';
import { TaxiIcon } from 'phosphor-react-native/src/icons/Taxi';
import { WrenchIcon } from 'phosphor-react-native/src/icons/Wrench';

export const categoryIcons = {
  'shopping-cart': ShoppingCartIcon,
  'house-line': HouseLineIcon,
  coffee: CoffeeIcon,
  taxi: TaxiIcon,
  'first-aid-kit': FirstAidKitIcon,
  gift: GiftIcon,
  'film-slate': FilmSlateIcon,
  'paw-print': PawPrintIcon,
  baby: BabyIcon,
  't-shirt': TShirtIcon,
  barbell: BarbellIcon,
  'airplane-tilt': AirplaneTiltIcon,
  'book-open': BookOpenIcon,
  'device-mobile': DeviceMobileIcon,
  wrench: WrenchIcon,
  'gas-pump': GasPumpIcon,
  scissors: ScissorsIcon,
  'game-controller': GameControllerIcon,
  briefcase: BriefcaseIcon,
  laptop: LaptopIcon,
  'arrow-u-up-left': ArrowUUpLeftIcon,
  'dots-three-outline': DotsThreeOutlineIcon,
} as const;

export const categoryIconNames: readonly string[] = Object.keys(categoryIcons);
